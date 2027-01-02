"use client";
// The seating's small windows: a party, a split, a category, the two sides, and the end of a list.
import { useState } from "react";
import { FolderInput, FolderPen, Split, Trash2, UserPlus, UsersRound } from "lucide-react";
import { Button } from "@/components/button";
import { fieldLabelClassName } from "@/components/control";
import { ModalStatus } from "@/components/modal-frame";
import { NumberField } from "@/components/number-field";
import { TextField } from "@/components/text-field";
import { MAX_COUNT, sideName, sideSuggestions, type Guest, type GuestGroup, type SideNo } from "@/lib/seating/types";
import type { SpecialMeal } from "@/lib/hosting/types";
import { BAD_PHONE, phoneTyped } from "@/lib/seating/input";
import { GroupField, guestsText, MealSelect, SideSelect } from "./fields";
import { SeatingDialog } from "./seating-dialog";

/** What the form of a party says. The category is its NAME: a new one is added on the way. */
export interface PartyFacts extends Pick<Guest, "name" | "count" | "meal" | "note" | "phone"> {
  group: string;
}

/** A party, new or known. `at`: the category a new one starts in. */
export function GuestDialog({ guest, groups, at = "", onSave, onClose }: { guest: Guest | null; groups: readonly GuestGroup[]; at?: string; onSave: (g: PartyFacts) => void; onClose: () => void }) {
  const [name, setName] = useState(guest?.name ?? "");
  const [count, setCount] = useState(guest?.count ?? 1);
  const [phone, setPhone] = useState(guest?.phone ?? "");
  const [group, setGroup] = useState(guest ? (groups.find((g) => g.id === guest.groupId)?.name ?? "") : at);
  const [meal, setMeal] = useState<SpecialMeal | null>(guest?.meal ?? null);
  const [note, setNote] = useState(guest?.note ?? "");
  const [added, setAdded] = useState("");
  // Said once the field is left, not at the first digit.
  const [phoneLeft, setPhoneLeft] = useState(false);
  const badPhone = !!phone.trim() && !phoneTyped(phone);
  const ready = !!name.trim() && !badPhone;
  const save = (another: boolean) => {
    if (badPhone) setPhoneLeft(true);
    if (!ready) return;
    onSave({ name: name.trim(), count, phone: phoneTyped(phone) ?? "", group: group.trim(), meal, note: note.trim() });
    if (!another) return onClose();
    setAdded(name.trim());
    setName("");
    setCount(1);
    setPhone("");
    setPhoneLeft(false);
    setMeal(null);
    setNote("");
    document.getElementById("guest-name")?.focus();
  };
  return (
    <SeatingDialog
      icon={UserPlus}
      title={guest ? "עריכת אורח" : "הוספת אורח"}
      onClose={onClose}
      footer={
        <>
          <ModalStatus live>{added ? `${added} ברשימה` : ""}</ModalStatus>
          {guest ? (
            <Button size="sm" variant="ghost" onClick={onClose}>
              ביטול
            </Button>
          ) : (
            <Button size="sm" variant="ghost" disabled={!ready} onClick={() => save(true)}>
              שמירה והוספת עוד
            </Button>
          )}
          <Button size="sm" disabled={!ready} onClick={() => save(false)}>
            שמירה
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          save(!guest);
        }}
      >
        <TextField id="guest-name" label="שם" value={name} onChange={setName} placeholder="משפחת כהן" autoFocus required autoComplete="off" />
        <div className="flex gap-3">
          <NumberField label="כמה אנשים" value={count} onChange={setCount} min={1} max={MAX_COUNT} decimals={0} className="w-24" />
          <div className="min-w-0 flex-1" onBlur={() => setPhoneLeft(true)}>
            <TextField label="טלפון" type="tel" dir="ltr" value={phone} onChange={setPhone} placeholder="050-1234567" autoComplete="off" error={phoneLeft && badPhone} errorMessage={BAD_PHONE} />
          </div>
        </div>
        <GroupField groups={groups} value={group} onChange={setGroup} />
        <div>
          <span className={fieldLabelClassName}>{count > 1 ? `מנה (לכל ${count} האנשים)` : "מנה"}</span>
          <MealSelect value={meal} onChange={setMeal} />
        </div>
        <TextField label="הערה" value={note} onChange={setNote} placeholder="כיסא גלגלים, ליד הבמה" />
        <button type="submit" className="sr-only" tabIndex={-1}>
          שמירה
        </button>
      </form>
    </SeatingDialog>
  );
}

export function SplitDialog({ guest, onSplit, onClose }: { guest: Guest; onSplit: (take: number, name: string) => void; onClose: () => void }) {
  const [take, setTake] = useState(Math.floor(guest.count / 2));
  const [name, setName] = useState(guest.name);
  return (
    <SeatingDialog
      icon={Split}
      title="פיצול לשתי רשומות"
      facts={<bdi>{`${guest.name} · ${guest.count}`}</bdi>}
      onClose={onClose}
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={onClose}>
            ביטול
          </Button>
          <Button
            size="sm"
            disabled={!name.trim()}
            onClick={() => {
              onSplit(take, name.trim());
              onClose();
            }}
          >
            פיצול ל־{guest.count - take} ו־{take}
          </Button>
        </>
      }
    >
      <p className="text-sm text-ink-soft">כך מושיבים משפחה אחת בשני שולחנות. הרשומה החדשה מתחילה בלי שולחן.</p>
      <NumberField label="כמה עוברים לרשומה החדשה" value={take} onChange={setTake} min={1} max={guest.count - 1} decimals={0} className="w-24" />
      <TextField label="שם הרשומה החדשה" value={name} onChange={setName} />
    </SeatingDialog>
  );
}

export function GroupDialog({ group, labels, taken, onSave, onClose }: { group: GuestGroup | null; labels: readonly string[]; taken: (name: string) => boolean; onSave: (name: string, side: SideNo | null) => void; onClose: () => void }) {
  const [name, setName] = useState(group?.name ?? "");
  const [side, setSide] = useState<SideNo | null>(group?.side ?? null);
  const clash = !!name.trim() && taken(name);
  const save = () => {
    if (!name.trim() || clash) return;
    onSave(name.trim(), side);
    onClose();
  };
  return (
    <SeatingDialog
      icon={FolderPen}
      title={group ? "עריכת קבוצה" : "קבוצה חדשה"}
      onClose={onClose}
      footer={
        <>
          {clash && <ModalStatus tone="alert">כבר יש קבוצה בשם הזה</ModalStatus>}
          <Button size="sm" variant="ghost" onClick={onClose}>
            ביטול
          </Button>
          <Button size="sm" disabled={!name.trim() || clash} onClick={save}>
            שמירה
          </Button>
        </>
      }
    >
      <TextField label="שם הקבוצה" value={name} onChange={setName} placeholder="חברים מהעבודה" autoFocus />
      <div>
        <span className={fieldLabelClassName}>צד</span>
        <SideSelect labels={labels} value={side} onChange={setSide} />
      </div>
    </SeatingDialog>
  );
}

/** Into which category: a press on one is the answer, and a new one is named here. */
export function MoveDialog({ groups, count, onMove, onClose }: { groups: readonly GuestGroup[]; count: number; /** "" = out of every one. */ onMove: (group: string) => void; onClose: () => void }) {
  const [name, setName] = useState("");
  const move = (to: string) => {
    onMove(to);
    onClose();
  };
  const row = "flex min-h-11 items-center gap-2 rounded-md px-3 text-start text-sm font-medium text-ink transition-colors hover:bg-tray";
  return (
    <SeatingDialog
      icon={FolderInput}
      title={count === 1 ? "לאיזו קבוצה להעביר?" : `לאיזו קבוצה להעביר ${count} רשומות?`}
      onClose={onClose}
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={onClose}>
            ביטול
          </Button>
          <Button size="sm" disabled={!name.trim()} onClick={() => move(name.trim())}>
            העברה לקבוצה החדשה
          </Button>
        </>
      }
    >
      {groups.length > 0 && (
        <div role="group" aria-label="הקבוצות" className="-mx-3 flex max-h-72 flex-col overflow-y-auto">
          {groups.map((g) => (
            <button key={g.id} type="button" className={row} onClick={() => move(g.name)}>
              <bdi className="min-w-0 truncate">{g.name}</bdi>
            </button>
          ))}
          <button type="button" className={`${row} text-ink-soft`} onClick={() => move("")}>
            ללא קבוצה
          </button>
        </div>
      )}
      <TextField label="קבוצה חדשה" value={name} onChange={setName} placeholder="חברים מהעבודה" autoComplete="off" />
    </SeatingDialog>
  );
}

export function SidesDialog({ labels, eventType, onSave, onClose }: { labels: readonly string[]; eventType?: string; onSave: (labels: string[]) => void; onClose: () => void }) {
  const offered = sideSuggestions(eventType);
  const [one, setOne] = useState(labels[0] ?? "");
  const [two, setTwo] = useState(labels[1] ?? "");
  const same = !!one.trim() && one.trim() === two.trim();
  return (
    <SeatingDialog
      icon={UsersRound}
      title="שמות הצדדים"
      onClose={onClose}
      footer={
        <>
          {same && <ModalStatus tone="alert">שני הצדדים צריכים שמות שונים</ModalStatus>}
          {!one && !two && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setOne(offered[0]);
                setTwo(offered[1]);
              }}
            >
              {offered[0]} ו{offered[1]}
            </Button>
          )}
          <Button
            size="sm"
            disabled={same}
            onClick={() => {
              onSave([one.trim(), two.trim()]);
              onClose();
            }}
          >
            שמירה
          </Button>
        </>
      }
    >
      <TextField label="צד ראשון" value={one} onChange={setOne} placeholder={sideName([], 1)} />
      <TextField label="צד שני" value={two} onChange={setTwo} placeholder={sideName([], 2)} />
    </SeatingDialog>
  );
}

/** Deleting the whole list: the number of guests is typed, so it is read first (DECIDE 10). */
export function ClearDialog({ total, locked, onClear, onClose }: { total: number; locked: boolean; onClear: () => Promise<string | null>; onClose: () => void }) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <SeatingDialog
      icon={Trash2}
      title="למחוק את רשימת האורחים?"
      facts={guestsText(total)}
      onClose={onClose}
      footer={
        <>
          {error && <ModalStatus tone="alert">{error}</ModalStatus>}
          <Button size="sm" variant="ghost" onClick={onClose}>
            ביטול
          </Button>
          <Button
            type="button"
            disabled={busy || typed.trim() !== String(total)}
            onClick={async () => {
              setBusy(true);
              const failed = await onClear();
              if (!failed) return onClose();
              setError(failed);
              setBusy(false);
            }}
            size="sm"
            variant="destroy"
          >
            <Trash2 className="h-[15px] w-[15px]" strokeWidth={2} />
            מחיקת הרשימה
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-ink-soft">כל השמות, הקבוצות והשיבוץ לשולחנות יימחקו, גם אצל הסטודיו והלקוחות. אי אפשר לשחזר. השולחנות בסקיצה לא משתנים.{locked && " ההושבה גם תיפתח מהנעילה, והלקוחות יוכלו להתחיל רשימה חדשה."}</p>
      <TextField label={`לאישור, להקליד את מספר האורחים: ${total}`} value={typed} onChange={setTyped} className="w-32" autoComplete="off" />
    </SeatingDialog>
  );
}

"use client";
// The seating's small windows: a party, a split, a category, the two sides, and the end of a list.
import { useState } from "react";
import { FolderInput, FolderPen, Split, Trash2, UserPlus, UsersRound } from "lucide-react";
import { Button } from "@/components/button";
import { fieldLabelClassName } from "@/components/control";
import { ModalStatus } from "@/components/modal-frame";
import { NumberField } from "@/components/number-field";
import { Select } from "@/components/select";
import { TextField } from "@/components/text-field";
import { MAX_COUNT, sideName, sideSuggestions, type Guest, type GuestGroup, type SideNo } from "@/lib/seating/types";
import type { SpecialMeal } from "@/lib/hosting/types";
import { guestsText, MealSelect, SideSelect } from "./fields";
import { SeatingDialog } from "./seating-dialog";

const NONE = "none";

function GroupSelect({ groups, value, onChange }: { groups: readonly GuestGroup[]; value: string | null; onChange: (id: string | null) => void }) {
  return <Select aria-label="קבוצה" className="w-full" value={value ?? NONE} onChange={(v) => onChange(v === NONE ? null : v)} options={[{ value: NONE, label: "ללא קבוצה" }, ...groups.map((g) => ({ value: g.id, label: g.name }))]} />;
}

export function GuestDialog({ guest, groups, onSave, onClose }: { guest: Guest | null; groups: readonly GuestGroup[]; onSave: (g: Pick<Guest, "name" | "count" | "groupId" | "meal" | "note">, another: boolean) => void; onClose: () => void }) {
  const [name, setName] = useState(guest?.name ?? "");
  const [count, setCount] = useState(guest?.count ?? 1);
  const [groupId, setGroupId] = useState<string | null>(guest?.groupId ?? null);
  const [meal, setMeal] = useState<SpecialMeal | null>(guest?.meal ?? null);
  const [note, setNote] = useState(guest?.note ?? "");
  const save = (another: boolean) => {
    if (!name.trim()) return;
    onSave({ name: name.trim(), count, groupId, meal, note: note.trim() }, another);
    if (another) {
      setName("");
      setCount(1);
      setMeal(null);
      setNote("");
      document.getElementById("guest-name")?.focus();
    } else onClose();
  };
  return (
    <SeatingDialog
      icon={UserPlus}
      title={guest ? "עריכת רשומה" : "הוספת אורח"}
      onClose={onClose}
      footer={
        <>
          <Button size="sm" disabled={!name.trim()} onClick={() => save(false)}>
            שמירה
          </Button>
          {!guest && (
            <Button size="sm" variant="ghost" disabled={!name.trim()} onClick={() => save(true)}>
              שמירה והוספת עוד
            </Button>
          )}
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
        <NumberField label="כמה אנשים" value={count} onChange={setCount} min={1} max={MAX_COUNT} decimals={0} className="w-24" />
        <div>
          <span className={fieldLabelClassName}>קבוצה</span>
          <GroupSelect groups={groups} value={groupId} onChange={setGroupId} />
        </div>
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
          <Button size="sm" disabled={!name.trim() || clash} onClick={save}>
            שמירה
          </Button>
          {clash && <ModalStatus tone="alert">כבר יש קבוצה בשם הזה</ModalStatus>}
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

export function MoveDialog({ groups, count, onMove, onClose }: { groups: readonly GuestGroup[]; count: number; onMove: (groupId: string | null) => void; onClose: () => void }) {
  const [to, setTo] = useState<string | null>(groups[0]?.id ?? null);
  return (
    <SeatingDialog
      icon={FolderInput}
      title={count === 1 ? "העברת הרשומה לקבוצה" : `העברת ${count} רשומות לקבוצה`}
      onClose={onClose}
      footer={
        <Button
          size="sm"
          onClick={() => {
            onMove(to);
            onClose();
          }}
        >
          העברה
        </Button>
      }
    >
      <GroupSelect groups={groups} value={to} onChange={setTo} />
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
          {same && <ModalStatus tone="alert">שני הצדדים צריכים שמות שונים</ModalStatus>}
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
          <Button size="sm" onClick={onClose}>
            ביטול
          </Button>
          <button
            type="button"
            disabled={busy || typed.trim() !== String(total)}
            onClick={async () => {
              setBusy(true);
              const failed = await onClear();
              if (!failed) return onClose();
              setError(failed);
              setBusy(false);
            }}
            className="ms-auto inline-flex h-9 items-center justify-center gap-1.5 rounded-pill px-4 text-[13px] font-bold text-alert-ink transition-colors hover:bg-alert-tint disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 className="h-[15px] w-[15px]" strokeWidth={2} />
            מחיקת הרשימה
          </button>
          {error && <ModalStatus tone="alert">{error}</ModalStatus>}
        </>
      }
    >
      <p className="text-sm leading-relaxed text-ink-soft">כל השמות, הקבוצות והשיבוץ לשולחנות יימחקו, גם אצל הסטודיו והלקוחות. אי אפשר לשחזר. השולחנות בסקיצה לא משתנים.{locked && " ההושבה גם תיפתח מהנעילה, והלקוחות יוכלו להתחיל רשימה חדשה."}</p>
      <TextField label={`לאישור, להקליד את מספר האורחים: ${total}`} value={typed} onChange={setTyped} className="w-32" autoComplete="off" />
    </SeatingDialog>
  );
}
